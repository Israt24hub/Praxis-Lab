import type { Lesson } from "../../types/content";

import { backpropagation } from "./backpropagation.ts";
import { classificationTransferLearning } from "./classification-transfer-learning.ts";
import { clusteringDimensionalityReduction } from "./clustering-dimensionality-reduction.ts";
import { convolutionFeatureMaps } from "./convolution-feature-maps.ts";
import { derivativesGradients } from "./derivatives-gradients.ts";
import { detectionSegmentation } from "./detection-segmentation.ts";
import { embeddings } from "./embeddings.ts";
import { featuresLabelsDatasets } from "./features-labels-datasets.ts";
import { forwardPropagation } from "./forward-propagation.ts";
import { gradientDescentOptimizers } from "./gradient-descent-optimizers.ts";
import { imagePreprocessingAugmentation } from "./image-preprocessing-augmentation.ts";
import { imageRepresentation } from "./image-representation.ts";
import { layersActivations } from "./layers-activations.ts";
import { learningFromData } from "./learning-from-data.ts";
import { linearAlgebraEssentials } from "./linear-algebra-essentials.ts";
import { lossFunctions } from "./loss-functions.ts";
import { metricsCrossValidation } from "./metrics-cross-validation.ts";
import { nlpEvaluationApplications } from "./nlp-evaluation-applications.ts";
import { optimizationFundamentals } from "./optimization-fundamentals.ts";
import { overfittingGeneralization } from "./overfitting-generalization.ts";
import { perceptronsNeurons } from "./perceptrons-neurons.ts";
import { poolingCnnArchitectures } from "./pooling-cnn-architectures.ts";
import { probabilityStatistics } from "./probability-statistics.ts";
import { regressionClassification } from "./regression-classification.ts";
import { regularizationDiagnostics } from "./regularization-diagnostics.ts";
import { sequenceModelsAttention } from "./sequence-models-attention.ts";
import { supervisedUnsupervised } from "./supervised-unsupervised.ts";
import { textPreprocessing } from "./text-preprocessing.ts";
import { tokenization } from "./tokenization.ts";
import { trainValidationTest } from "./train-validation-test.ts";
import { treesEnsembles } from "./trees-ensembles.ts";
import { vectorsMatricesTensors } from "./vectors-matrices-tensors.ts";
import { visionEvaluationInterpretation } from "./vision-evaluation-interpretation.ts";
import { vocabularyTokenIds } from "./vocabulary-token-ids.ts";
import { wordSentenceRepresentations } from "./word-sentence-representations.ts";

/*
 * Complete lessons, keyed by id. To publish a lesson: add its file here and set
 * `lessonId` on the matching topic in src/content/paths.ts.
 */
export const lessons: Record<string, Lesson> = {
  [linearAlgebraEssentials.id]: linearAlgebraEssentials,
  [vectorsMatricesTensors.id]: vectorsMatricesTensors,
  [probabilityStatistics.id]: probabilityStatistics,
  [derivativesGradients.id]: derivativesGradients,
  [optimizationFundamentals.id]: optimizationFundamentals,
  [learningFromData.id]: learningFromData,
  [featuresLabelsDatasets.id]: featuresLabelsDatasets,
  [supervisedUnsupervised.id]: supervisedUnsupervised,
  [regressionClassification.id]: regressionClassification,
  [treesEnsembles.id]: treesEnsembles,
  [clusteringDimensionalityReduction.id]: clusteringDimensionalityReduction,
  [trainValidationTest.id]: trainValidationTest,
  [overfittingGeneralization.id]: overfittingGeneralization,
  [metricsCrossValidation.id]: metricsCrossValidation,
  [perceptronsNeurons.id]: perceptronsNeurons,
  [layersActivations.id]: layersActivations,
  [forwardPropagation.id]: forwardPropagation,
  [lossFunctions.id]: lossFunctions,
  [backpropagation.id]: backpropagation,
  [gradientDescentOptimizers.id]: gradientDescentOptimizers,
  [regularizationDiagnostics.id]: regularizationDiagnostics,
  [imageRepresentation.id]: imageRepresentation,
  [imagePreprocessingAugmentation.id]: imagePreprocessingAugmentation,
  [convolutionFeatureMaps.id]: convolutionFeatureMaps,
  [poolingCnnArchitectures.id]: poolingCnnArchitectures,
  [classificationTransferLearning.id]: classificationTransferLearning,
  [detectionSegmentation.id]: detectionSegmentation,
  [visionEvaluationInterpretation.id]: visionEvaluationInterpretation,
  [textPreprocessing.id]: textPreprocessing,
  [tokenization.id]: tokenization,
  [vocabularyTokenIds.id]: vocabularyTokenIds,
  [wordSentenceRepresentations.id]: wordSentenceRepresentations,
  [embeddings.id]: embeddings,
  [sequenceModelsAttention.id]: sequenceModelsAttention,
  [nlpEvaluationApplications.id]: nlpEvaluationApplications,
};
